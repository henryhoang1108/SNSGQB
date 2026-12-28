import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const configuredAndroid = process.env.GOOGLE_SERVICES_JSON?.trim();
  const configuredIos = process.env.GOOGLE_SERVICE_INFO_PLIST?.trim();
  const androidFile = configuredAndroid || "./google-services.json";
  const iosFile = configuredIos
    || ["./GoogleService-Info.plist", "./GoogleService-Info_3910.plist"]
      .find(file => existsSync(resolve(__dirname, file)))
    || "./GoogleService-Info.plist";
  const enableFirebase = process.env.ENABLE_FIREBASE === "true";
  const hasAndroid = enableFirebase && existsSync(resolve(__dirname, androidFile));
  const hasIos = enableFirebase && existsSync(resolve(__dirname, iosFile));
  return {
    ...config,
    name: "SQB",
    slug: "sqb",
    android: {
      ...config.android,
      package: "vn.hust.sqb",
      ...(hasAndroid ? { googleServicesFile: androidFile } : {}),
      ...(hasAndroid ? { permissions: [...new Set([...(config.android?.permissions ?? []), "android.permission.POST_NOTIFICATIONS"])] } : {}),
    },
    ios: {
      ...config.ios,
      bundleIdentifier: "vn.hust.sqb",
      ...(hasIos ? { googleServicesFile: iosFile } : {}),
      ...(hasIos ? { entitlements: { ...config.ios?.entitlements, "aps-environment": process.env.APNS_ENVIRONMENT === "production" ? "production" : config.ios?.entitlements?.["aps-environment"] ?? "development" }, infoPlist: { ...config.ios?.infoPlist, UIBackgroundModes: [...new Set([...(config.ios?.infoPlist?.UIBackgroundModes as string[] ?? []), "remote-notification"])] } } : {}),
    },
    plugins: [
      ...(config.plugins ?? []),
      ...((hasAndroid || hasIos) ? ["@react-native-firebase/app", "@react-native-firebase/messaging"] : []),
      "expo-notifications",
      "expo-background-task",
      "./plugins/with-live-alerts-service",
    ],
    extra: {
      ...config.extra,
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? config.extra?.apiBaseUrl,
      wsBaseUrl: process.env.EXPO_PUBLIC_WS_BASE_URL ?? config.extra?.wsBaseUrl,
      firebaseAndroidEnabled: hasAndroid,
      firebaseIosEnabled: hasIos,
    },
  };
};
