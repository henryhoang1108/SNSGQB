import { useEffect, useRef } from "react";
import { useChatConnection } from "./connection.store";
import { createChatActivity } from "./activity";
import type { Message } from "./model";

export function useRoomActivity(owner: string, id: number | null, active: boolean, viewerId?: number, canStop?: () => boolean) {
  const connected = useChatConnection(state => state.owner === owner && state.state === "connected");
  const state = useRef({ active, connected, viewerId, canStop }); state.current = { active, connected, viewerId, canStop };
  const activity = useRef<ReturnType<typeof createChatActivity> | null>(null);
  const visible = useRef(0);
  useEffect(() => {
    if (id == null) return;
    const controller = createChatActivity(owner, id, () => state.current.active && state.current.connected,
      () => state.current.connected && (state.current.canStop?.() ?? state.current.active));
    activity.current = controller;
    return () => { controller.dispose(); activity.current = null; visible.current = 0; };
  }, [owner, id]);
  useEffect(() => {
    activity.current?.resetConnection();
    if (active && connected && visible.current) activity.current?.read(visible.current);
  }, [active, connected]);
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 500 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: Message; isViewable: boolean }[] }) => {
    const incoming = viewableItems.filter(token => token.isViewable && token.item.sender_id != null && token.item.sender_id !== state.current.viewerId);
    visible.current = Math.max(0, ...incoming.map(token => token.item.message_id ?? 0));
    if (visible.current) activity.current?.read(visible.current);
  }).current;
  return { viewabilityConfig, onViewableItemsChanged, typing: (value: boolean) => activity.current?.typing(value), stop: () => activity.current?.stop() };
}
