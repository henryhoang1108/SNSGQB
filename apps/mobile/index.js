// Registers the background check for new messages and notifications before the app starts, so Android can
// run it even when the app is closed; then hands over to Expo Router as usual.
import "./src/features/push/local-alerts";
import "expo-router/entry";
