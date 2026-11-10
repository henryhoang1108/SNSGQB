import ProfileScreen from "@/features/profile/ProfileScreen";
import { ProtectedLayout, SessionRequired } from "@/components/Access";
export default function ProfileTab() { return <ProtectedLayout fallback={<SessionRequired fullSafeArea feature="Hồ sơ cá nhân" />}><ProfileScreen /></ProtectedLayout>; }
