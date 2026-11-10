import { ProtectedLayout } from "@/components/Access";
import PushSettingsScreen from "@/features/push/PushSettingsScreen";
export default function PushSettingsRoute() { return <ProtectedLayout><PushSettingsScreen /></ProtectedLayout>; }
