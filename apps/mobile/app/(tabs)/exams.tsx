import ExamsScreen from "@/features/exams/ExamsScreen";
import { ProtectedLayout, SessionRequired } from "@/components/Access";
export default function ExamsTab() { return <ProtectedLayout fallback={<SessionRequired fullSafeArea />}><ExamsScreen fullSafeArea /></ProtectedLayout>; }
