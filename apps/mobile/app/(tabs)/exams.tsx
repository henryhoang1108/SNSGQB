import ExamsScreen from "@/features/exams/ExamsScreen";
import { ProtectedLayout } from "@/components/Access";
export default function ExamsTab() { return <ProtectedLayout><ExamsScreen fullSafeArea /></ProtectedLayout>; }
