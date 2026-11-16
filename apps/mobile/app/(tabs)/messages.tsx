import ConversationsScreen from "@/features/chat/ConversationsScreen";
import { ProtectedLayout, SessionRequired } from "@/components/Access";
export default function MessagesTab() { return <ProtectedLayout fallback={<SessionRequired fullSafeArea feature="Tin nhắn" />}><ConversationsScreen /></ProtectedLayout>; }
