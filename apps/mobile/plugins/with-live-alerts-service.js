const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Lets the app keep a small "SQB đang chạy" service so new messages and notifications can be checked
 * every 30 seconds while the app is in the background. Android 14+ asks every such service to say what
 * it is for: this one relays messages, so it is declared as "remoteMessaging".
 */
const SERVICE = "com.asterinet.react.bgactions.RNBackgroundActionsTask";
const PERMISSIONS = ["android.permission.FOREGROUND_SERVICE", "android.permission.FOREGROUND_SERVICE_REMOTE_MESSAGING"];

module.exports = function withLiveAlertsService(config) {
  return withAndroidManifest(config, mod => {
    const manifest = mod.modResults.manifest;
    manifest.$["xmlns:tools"] = manifest.$["xmlns:tools"] ?? "http://schemas.android.com/tools";
    manifest["uses-permission"] = manifest["uses-permission"] ?? [];
    for (const name of PERMISSIONS) {
      if (!manifest["uses-permission"].some(item => item.$["android:name"] === name)) {
        manifest["uses-permission"].push({ $: { "android:name": name } });
      }
    }
    const app = manifest.application[0];
    app.service = (app.service ?? []).filter(item => item.$["android:name"] !== SERVICE);
    app.service.push({ $: { "android:name": SERVICE, "android:foregroundServiceType": "remoteMessaging", "android:exported": "false", "tools:node": "merge" } });
    return mod;
  });
};
