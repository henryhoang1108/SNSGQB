import { useRef, useState } from "react";
import { errorMessage } from "@/utils/errors";
import { RefreshControl, Switch, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ApiError } from "@/api/client";
import { LecturerOnly } from "@/components/Access";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { confirmDiscardChanges, useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "./model";
import { useCatalogScope } from "./queries";
import { canEditTopic, topicName, type EditableTopic, type TopicChange } from "./topics";
import { useManagedTopics, useSaveTopic } from "./topics.queries";

export default function ManageTopicsScreen() {
  const { subjectId } = useLocalSearchParams<{ subjectId?: string | string[] }>();
  const id = routeId(subjectId);
  const scope = useCatalogScope();
  return <LecturerOnly>{id == null
    ? <ScreenContainer><EmptyState title="Mã môn học không hợp lệ" /></ScreenContainer>
    : <TopicManager key={`${scope}:${id}`} subjectId={id} />}</LecturerOnly>;
}

type Draft = { original?: EditableTopic; name: string; active: boolean };

function TopicManager({ subjectId }: { subjectId: number }) {
  const { colors, typography } = useAppTheme();
  const catalog = useManagedTopics(subjectId);
  const mutation = useSaveTopic(subjectId);
  const saving = useRef(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const topics = catalog.data ?? [];
  const original = draft?.original;
  const dirty = !!draft && (draft.name !== (original?.name ?? "") || draft.active !== (original?.active ?? true));
  useUnsavedChanges(dirty, mutation.isPending);
  const current = original && topics.find(item => item.id === original.id);
  const stale = !!original && (current?.version !== original.version
    || (mutation.error instanceof ApiError && mutation.error.status === 412));
  const newer = current && canEditTopic(current) && current.version !== original?.version ? current : null;

  function open(item?: EditableTopic) {
    setDraft({ original: item, name: item?.name ?? "", active: item?.active ?? true });
    setFieldError(undefined);
    mutation.reset();
  }

  function save() {
    if (!draft || saving.current || stale || catalog.error) return;
    const parsed = topicName.safeParse(draft.name);
    if (!parsed.success) { setFieldError(parsed.error.issues[0]?.message); return; }
    const name = parsed.data;
    if (topics.some(item => (!original || item.id !== original.id) && item.name?.trim().toLowerCase() === name.toLowerCase())) {
      setFieldError("Tên chủ đề đã tồn tại trong môn học."); return;
    }
    const change: TopicChange = original
      ? { kind: "update", id: original.id, version: original.version, name, active: draft.active }
      : { kind: "create", name, active: draft.active };
    saving.current = true;
    mutation.mutate(change, {
      onSuccess: () => setDraft(null),
      onSettled: () => { saving.current = false; },
    });
  }

  if (catalog.isPending) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (catalog.error && (!draft || !canDisplayCachedRead(catalog.error))) {
    return <ScreenContainer><ErrorState message={errorMessage(catalog.error)} onRetry={() => void catalog.refetch()} /></ScreenContainer>;
  }
  if (draft) return <ScreenContainer><AppCard>
    <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>{original ? "Chỉnh sửa chủ đề" : "Tạo chủ đề"}</Text>
    <AppTextInput label="Tên chủ đề" value={draft.name} error={fieldError} editable={!mutation.isPending}
      onChangeText={name => { setDraft({ ...draft, name }); setFieldError(undefined); }} />
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ ...typography.body, color: colors.textPrimary }}>Đang sử dụng</Text>
      <Switch accessibilityLabel="Đang sử dụng" value={draft.active} disabled={mutation.isPending}
        onValueChange={active => setDraft({ ...draft, active })} />
    </View>
    {catalog.error ? <ErrorState message={errorMessage(catalog.error)} onRetry={() => void catalog.refetch()} /> : stale ? <>
      <Feedback tone="error" message="Chủ đề đã thay đổi từ khi bạn mở. Dùng phiên bản mới nhất để chỉnh sửa tiếp." />
      {newer
        ? <AppButton icon="refresh" title="Dùng phiên bản mới nhất" variant="secondary" disabled={mutation.isPending} onPress={() => confirmDiscardChanges(dirty, () => open(newer))} />
        : <AppButton icon="refresh" title="Tải lại danh mục" variant="secondary" loading={catalog.isFetching} onPress={() => void catalog.refetch()} />}
    </> : <Feedback tone="error" message={mutation.error?.message ?? null} />}
    <AppButton title="Lưu chủ đề" loading={mutation.isPending} disabled={stale || !!catalog.error} onPress={save} />
    <AppButton title="Hủy" variant="ghost" disabled={mutation.isPending} onPress={() => confirmDiscardChanges(dirty, () => { setDraft(null); mutation.reset(); })} />
  </AppCard></ScreenContainer>;

  return <ScreenContainer refreshControl={<RefreshControl refreshing={catalog.isRefetching} onRefresh={() => void catalog.refetch()} />}>
    <AppButton icon="plus" title="Tạo chủ đề" onPress={() => open()} />
    {topics.length === 0 && <EmptyState title="Môn này chưa có chủ đề" />}
    {topics.map((item, index) => <AppCard key={item.id ?? `missing-${index}`}>
      <Text style={{ ...typography.subheading, color: colors.textPrimary }}>{item.name ?? "Chủ đề chưa có tên"}</Text>
      <Text style={{ ...typography.body, color: colors.textMuted }}>
        {item.active == null ? "Chưa rõ trạng thái" : item.active ? "Đang sử dụng" : "Đã ngừng sử dụng"}
      </Text>
      {canEditTopic(item) && <AppButton icon="edit" title="Chỉnh sửa" variant="secondary"
        accessibilityLabel={`Chỉnh sửa ${item.name}`} onPress={() => open(item)} />}
    </AppCard>)}
  </ScreenContainer>;
}
