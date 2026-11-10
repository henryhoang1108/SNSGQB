/** Keep native Firebase outside the Expo Go execution path. */
export async function loadMessaging() { return (await import("@react-native-firebase/messaging")).default; }
