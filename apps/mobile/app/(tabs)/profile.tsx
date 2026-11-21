import ProfileScreen from "@/features/profile/ProfileScreen";
import { ProtectedLayout } from "@/components/Access";
export default function ProfileTab() { return <ProtectedLayout><ProfileScreen /></ProtectedLayout>; }
