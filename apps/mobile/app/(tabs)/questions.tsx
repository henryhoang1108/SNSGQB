import CatalogScreen from "@/features/questionbank/CatalogScreen";
import { ProtectedLayout } from "@/components/Access";
export default function QuestionsTab() { return <ProtectedLayout><CatalogScreen /></ProtectedLayout>; }
