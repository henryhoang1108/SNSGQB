import { useEffect } from "react";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useAuthStore, enableDeviceFid } from "@/store/auth.store";
import { queryClient } from "@/api/query-client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { isDeviceFidEnabled } from "@/features/auth/device";
import { showToast } from "@/components/Toast";
import { plainWording } from "@/utils/wording";
import { listenToNativePush, nativePushAvailable, requestPushPermission, type PushPreview } from "./native";

const ASKED_KEY = "sqb.push_permission_asked";

/**
 * Like other social apps, ask for notification permission once after the first sign-in and link the device,
 * instead of waiting for the person to find the switch in Settings. Turning it off in Settings is respected.
 */
async function askOnce(current: () => boolean) {
  if (!nativePushAvailable() || await SecureStore.getItemAsync(ASKED_KEY) === "1" || !await isDeviceFidEnabled()) return;
  await SecureStore.setItemAsync(ASKED_KEY, "1");
  if (!current() || !await requestPushPermission() || !current()) return;
  await enableDeviceFid();
}

/** While the app is open the system does not show pushes, so they appear as an in-app banner. */
function showOpenAppPush(preview?: PushPreview) {
  if (!preview) return;
  const title = plainWording(preview.title?.trim()); const body = plainWording(preview.body?.trim());
  showToast(title && body ? `${title}: ${body}` : (title || body)!, "info", "bell");
}

export function useNativePush() {
  useAuthStore(s => s.user); const owner = questionBankScope();
  useEffect(() => {
    if (!owner) return;
    let active = true; let stop: (() => void) | undefined;
    const current = () => active && owner === questionBankScope();
    const auth = useAuthStore.subscribe(() => { if (!current()) { active = false; stop?.(); } });
    void listenToNativePush(current, preview => {
      if (!current()) return;
      void queryClient.invalidateQueries({ queryKey: ["notifications", owner] });
      showOpenAppPush(preview);
    }, () => { if (current()) router.push("/notifications"); })
      .then(cleanup => { if (current()) stop = cleanup; else cleanup(); }).catch(() => {});
    void askOnce(current).catch(() => {});
    // Loaded on demand so screens and tests that never sign in do not pull in the notification modules.
    void import("./local-alerts").then(alerts => alerts.startLocalAlerts()).catch(() => {});
    return () => { active = false; auth(); stop?.(); };
  }, [owner]);
  useEffect(() => {
    if (owner) return;
    void import("./local-alerts").then(alerts => alerts.stopLocalAlerts()).catch(() => {});
  }, [owner]);
}
