import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const androidFile = process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json";
  const iosFile = process.env.GOOGLE_SERVICE_INFO_PLIST ?? "./GoogleService-Info.plist";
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
    },
    ios: {
      ...config.ios,
      bundleIdentifier: "vn.hust.sqb",
      ...(hasIos ? { googleServicesFile: iosFile } : {}),
    },
    plugins: [
      ...(config.plugins ?? []),
      ...((hasAndroid || hasIos) ? ["@react-native-firebase/app"] : []),
    ],
    extra: {
      ...config.extra,
      demoMode: process.env.EXPO_PUBLIC_DEMO_MODE !== "false",
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? config.extra?.apiBaseUrl,
      wsBaseUrl: process.env.EXPO_PUBLIC_WS_BASE_URL ?? config.extra?.wsBaseUrl,
      firebaseAndroidEnabled: hasAndroid,
      firebaseIosEnabled: hasIos,
    },
  };
};
