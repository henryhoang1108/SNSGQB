import { useLocalSearchParams } from "expo-router";
import { AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { routeId } from "@/features/questionbank/model";
import { useAuthStore } from "@/store/auth.store";
import { useExam, useExamOwner } from "./queries";
import { examError, isMissingExam } from "./service";
import { ExamInfo, ExamMatrices, ExamQuestions } from "./components";
import { ExamExportPanel } from "./ExamExportPanel";

export default function ExamDetailScreen() {
  const id = routeId(useLocalSearchParams<{ examId?: string | string[] }>().examId);
  const owner = useExamOwner(); const query = useExam(id);
  const role = useAuthStore(s => s.user?.role);
  const data = !isMissingExam(query.error) && canDisplayCachedRead(query.error) ? query.data : undefined;
  if (role !== "LECTURER") return <ScreenContainer><Feedback tone="info" message="Xem đề thi dành cho giảng viên." /></ScreenContainer>;
  return <ScreenContainer>
    {id == null ? <EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /> : query.isPending ? <LoadingState /> : <>
      {query.error && <ErrorState message={examError(query.error)} onRetry={() => void query.refetch()} />}
      {data && <>
        <AppCard><ExamInfo exam={data} /></AppCard><ExamMatrices exam={data} />
        {owner && <ExamExportPanel key={`${owner}:${id}`} owner={owner} id={id} />}
        <ExamQuestions exam={data} />
        {!data.questions?.length && <EmptyState title="Đề chưa có câu hỏi" />}
      </>}
    </>}
  </ScreenContainer>;
}
