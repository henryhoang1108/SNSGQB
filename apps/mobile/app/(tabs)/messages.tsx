import ConversationsScreen from "@/features/chat/ConversationsScreen";
import { ProtectedLayout } from "@/components/Access";
export default function MessagesTab() { return <ProtectedLayout><ConversationsScreen /></ProtectedLayout>; }
