import CatalogScreen from "@/features/questionbank/CatalogScreen";
import { ProtectedLayout, SessionRequired } from "@/components/Access";
export default function QuestionsTab() { return <ProtectedLayout fallback={<SessionRequired fullSafeArea feature="Ngân hàng câu hỏi" />}><CatalogScreen /></ProtectedLayout>; }
