import { useRef, useState } from "react";
import { Alert, Text } from "react-native";
import { useIsFocused } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { canDisplayCachedRead } from "@/api/cache-access";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { retryCatalog, useCatalogScope, useSubjects } from "@/features/questionbank/queries";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useMySubmissions } from "@/features/questionbank/submissions.queries";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { getPredictionClasses, predictionClassesKey, predictionError, sendAcademicPrediction, type AcademicGame, type PredictionInput } from "./academic-predictions";
import { gameResultsError, predictionHistoryKey, uniqueRows } from "./results";

type Choice = { id: number; title: string; detail?: string; unavailable?: boolean };
type Choices = {
  choices: Choice[]; pending: boolean; fetching: boolean; error: Error | null; refresh: () => void;
  more?: () => void;
};

const rules = {
  "game-1": "Dự đoán số sinh viên trong lớp sẽ nộp câu hỏi ngày mai. Hạn gửi trước 22:00. Máy chủ xác nhận hạn gửi.",
  "game-2": "Chọn phiên đề xuất của bạn và dự đoán số câu do AI hoặc con người tạo sẽ được duyệt. Bỏ trống loại bạn không dự đoán.",
  "game-4": "Chọn môn học và dự đoán tổng số câu hỏi trong ngân hàng đề khi học kỳ kết thúc.",
};
const maxCount = 2_147_483_647;
const digits = (value: string) => /^\d+$/.test(value) ? Number(value) : NaN;

export default function AcademicPredictionScreen({ game }: { game: AcademicGame }) {
  const owner = useCatalogScope();
  if (!owner) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (game === "game-1") return <ClassPrediction key={owner} owner={owner} />;
  if (game === "game-2") return <SessionPrediction key={owner} owner={owner} />;
  return <SubjectPrediction key={owner} owner={owner} />;
}

function ClassPrediction({ owner }: { owner: string }) {
  const focused = useIsFocused();
  const online = useNetworkStore(state => state.online !== false);
  const query = useQuery({
    queryKey: predictionClassesKey(owner), enabled: focused && online, staleTime: 0, retry: retryCatalog,
    queryFn: ({ signal }) => getPredictionClasses(owner, signal),
  });
  const rows = canDisplayCachedRead(query.error) ? query.data ?? [] : [];
  const choices = uniqueRows(rows, item => item.course_class_id).flatMap(item => item.course_class_id == null ? [] : [{
    id: item.course_class_id, title: item.class_code ?? `Lớp ${item.course_class_id}`,
    detail: [item.subject_name, item.lecturer_name, item.already_predicted === true
      ? item.predicted_count == null ? "Đã dự đoán" : `Đã dự đoán ${item.predicted_count} sinh viên`
      : item.already_predicted === false ? "Chưa dự đoán" : "Chưa xác nhận đủ điều kiện"].filter(Boolean).join(" · "),
    unavailable: item.already_predicted !== false,
  }]);
  return <PredictionForm owner={owner} game="game-1" choices={choices}
    pending={query.isPending} fetching={query.isFetching} error={query.error} refresh={() => void query.refetch()} />;
}

function SessionPrediction({ owner }: { owner: string }) {
  const query = useMySubmissions();
  const rows = canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(page => page.contents ?? []) ?? [] : [];
  const choices = uniqueRows(rows, item => item.session_id).flatMap(item => item.session_id == null || item.session_id <= 0 ? [] : [{
    id: item.session_id, title: item.title || item.session_code || "Phiên đề xuất",
    detail: [item.subject_name, item.class_code].filter(Boolean).join(" · "),
  }]);
  return <PredictionForm owner={owner} game="game-2" choices={choices} pending={query.isPending} fetching={query.isFetching}
    error={query.error} refresh={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
    more={query.hasNextPage ? () => void query.fetchNextPage({ cancelRefetch: false }) : undefined} />;
}

function SubjectPrediction({ owner }: { owner: string }) {
  const online = useNetworkStore(state => state.online !== false);
  const query = useSubjects(online);
  const choices = canDisplayCachedRead(query.error) ? (query.data ?? []).flatMap(item => item.subject_id == null ? [] : [{
    id: item.subject_id, title: [item.code, item.name].filter(Boolean).join(" · ") || `Môn ${item.subject_id}`,
  }]) : [];
  return <PredictionForm owner={owner} game="game-4" choices={choices}
    pending={query.isPending} fetching={query.isFetching} error={query.error} refresh={() => void query.refetch()} />;
}

function PredictionForm({ owner, game, choices, pending, fetching, error, refresh, more }: Choices & { owner: string; game: AcademicGame }) {
  const { colors, typography } = useAppTheme();
  const online = useNetworkStore(state => state.online !== false);
  const focused = useIsFocused();
  const cache = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [confirmed, setConfirmed] = useState<ReadonlySet<number>>(() => new Set());
  const [existing, setExisting] = useState<ReadonlySet<number>>(() => new Set());
  const submitting = useRef(false);
  const confirmationOpen = useRef(false);
  const choice = choices.find(item => item.id === selectedId);
  const min = game === "game-1" ? 1 : 0;
  const max = game === "game-1" ? 1_000_000 : maxCount;
  const firstValue = digits(first);
  const secondValue = digits(second);
  const firstValid = Number.isInteger(firstValue) && firstValue >= min && firstValue <= max;
  const secondValid = Number.isInteger(secondValue) && secondValue >= 0 && secondValue <= maxCount;
  const valid = game === "game-2"
    ? (!first || firstValid) && (!second || secondValid) && (firstValid || secondValid)
    : firstValid;
  const mutation = useMutation({
    retry: false,
    mutationFn: (input: PredictionInput) => sendAcademicPrediction(owner, input),
    onSuccess: async receipt => {
      if (owner !== questionBankScope()) return;
      const id = receipt.target_id!;
      setConfirmed(previous => new Set([...previous, id]));
      await cache.invalidateQueries({ queryKey: predictionHistoryKey(owner), exact: true });
    },
    onSettled: (_receipt, failure, input) => {
      if (owner !== questionBankScope()) return;
      if (failure instanceof ApiError && failure.status === 409 && input.game !== "game-1") {
        const id = input.game === "game-2" ? input.session_id : input.subject_id;
        setExisting(previous => new Set([...previous, id]));
      }
      if (game === "game-1") {
        return cache.invalidateQueries({ queryKey: predictionClassesKey(owner), exact: true });
      }
    },
  });
  const locked = mutation.isPending;
  const conflict = mutation.error instanceof ApiError && mutation.error.status === 409;
  const alreadySent = choice != null && (confirmed.has(choice.id) || existing.has(choice.id));
  const unavailable = mutation.error instanceof ApiError && [403, 404].includes(mutation.error.status);
  const disabled = !online || !focused || locked || fetching || !!error || !choice || !!choice.unavailable || alreadySent || !valid;
  const latest = useRef({ selectedId, first, second, disabled });
  latest.current = { selectedId, first, second, disabled };

  function select(item: Choice) {
    if (locked || item.unavailable || selectedId === item.id) return;
    setSelectedId(item.id); setFirst(""); setSecond(""); mutation.reset();
  }

  function confirm() {
    if (disabled || !choice || submitting.current || confirmationOpen.current || owner !== questionBankScope()) return;
    const id = choice.id;
    const body: PredictionInput = game === "game-1" ? { game, course_class_id: id, predicted_count: firstValue }
      : game === "game-2" ? {
        game, session_id: id, ...(firstValid ? { predicted_llm_count: firstValue } : {}),
        ...(secondValid ? { predicted_human_count: secondValue } : {}),
      } : { game, subject_id: id, predicted_bank_size: firstValue };
    const amount = game === "game-2"
      ? [firstValid && `AI: ${firstValue}`, secondValid && `Con người: ${secondValue}`].filter(Boolean).join(" · ")
      : first;
    confirmationOpen.current = true;
    Alert.alert("Gửi dự đoán?", `${choice.title} · ${amount}\nSau khi gửi, bạn có thể không sửa được dự đoán.`, [
      { text: "Xem lại", style: "cancel", onPress: () => { confirmationOpen.current = false; } },
      { text: "Gửi dự đoán", onPress: () => {
        confirmationOpen.current = false;
        if (submitting.current || latest.current.disabled || latest.current.selectedId !== id ||
          latest.current.first !== first || latest.current.second !== second || owner !== questionBankScope()) return;
        submitting.current = true;
        void mutation.mutateAsync(body).catch(() => {}).finally(() => { submitting.current = false; });
      } },
    ]);
  }

  function edit(value: string, setValue: (next: string) => void) {
    setValue(value);
    if (!conflict || game === "game-1") mutation.reset();
  }

  const firstLabel = game === "game-1" ? "Số sinh viên dự đoán" : game === "game-2" ? "Số câu do AI tạo" : "Số câu trong ngân hàng đề";
  return <ScreenContainer>
    <Feedback tone="info" message={rules[game]} />
    {!online && <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." />}
    {pending && online && <LoadingState />}
    {error && <ErrorState message={gameResultsError(error)} onRetry={online && !fetching ? refresh : undefined} />}
    {!pending && !error && !choices.length && <EmptyState title={game === "game-1" ? "Không có lớp để tham gia" : game === "game-2" ? "Bạn chưa có phiên đề xuất" : "Chưa có môn học"} />}
    {!!choices.length && <AppCard>
      <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>
        {game === "game-1" ? "Chọn lớp học phần" : game === "game-2" ? "Chọn phiên của bạn" : "Chọn môn học"}
      </Text>
      {choices.map(item => <AppButton key={item.id} title={item.title} description={item.detail}
        variant="secondary" selected={selectedId === item.id} disabled={locked || item.unavailable} onPress={() => select(item)} />)}
      {more && <AppButton title="Tải thêm phiên" variant="ghost" disabled={!online || fetching || locked} onPress={more} />}
    </AppCard>}
    {choice && <AppCard>
      <Text style={{ ...typography.subheading, color: colors.textPrimary }}>{choice.title}</Text>
      {alreadySent ? <Feedback message={existing.has(choice.id) ? "Đã tham gia trước đó." : "Đã gửi dự đoán."} /> : <>
        {game !== "game-1" && <Feedback tone="info" message="Máy chủ sẽ kiểm tra điều kiện khi bạn gửi." />}
        <AppTextInput label={firstLabel} keyboardType="number-pad" value={first} editable={!locked && !choice.unavailable}
          status={firstValid ? "complete" : first ? "incomplete" : "neutral"}
          error={first && !firstValid ? (game === "game-1" ? "Nhập số nguyên từ 1 đến 1.000.000." : "Nhập số nguyên từ 0 đến 2.147.483.647.") : undefined}
          onChangeText={value => edit(value, setFirst)} />
        {game === "game-2" && <AppTextInput label="Số câu do con người tạo" keyboardType="number-pad" value={second} editable={!locked}
          status={secondValid ? "complete" : second ? "incomplete" : "neutral"}
          error={second && !secondValid ? "Nhập số nguyên từ 0 đến 2.147.483.647." : undefined}
          onChangeText={value => edit(value, setSecond)} />}
        <AppButton title="Xem lại dự đoán" icon="check" loading={locked} disabled={disabled} onPress={confirm} />
      </>}
    </AppCard>}
    {mutation.error && <Feedback tone="error" message={predictionError(mutation.error, game)} />}
    {unavailable && game !== "game-1" && <AppButton title="Tải lại danh sách" variant="secondary" disabled={!online || fetching || locked}
      onPress={refresh} />}
  </ScreenContainer>;
}
