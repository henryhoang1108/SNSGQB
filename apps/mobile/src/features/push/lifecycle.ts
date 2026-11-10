import { useEffect } from "react";
import { router } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { queryClient } from "@/api/query-client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { listenToNativePush } from "./native";
import { DEMO_MODE } from "@/demo";
export function useNativePush() {
  useAuthStore(s => s.user); const owner = questionBankScope();
  useEffect(() => {
    if (!owner || DEMO_MODE) return;
    let active = true; let stop: (() => void) | undefined;
    const current = () => active && owner === questionBankScope();
    const auth = useAuthStore.subscribe(() => { if (!current()) { active = false; stop?.(); } });
    void listenToNativePush(current, () => { if (current()) void queryClient.invalidateQueries({ queryKey: ["notifications", owner] }); }, () => { if (current()) router.push("/notifications"); })
      .then(cleanup => { if (current()) stop = cleanup; else cleanup(); }).catch(() => {});
    return () => { active = false; auth(); stop?.(); };
  }, [owner]);
}
