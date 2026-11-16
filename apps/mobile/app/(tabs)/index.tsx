import FeedScreen from "@/features/social/FeedScreen";
import { ProtectedLayout } from "@/components/Access";
export default function HomeTab() { return <ProtectedLayout><FeedScreen /></ProtectedLayout>; }
