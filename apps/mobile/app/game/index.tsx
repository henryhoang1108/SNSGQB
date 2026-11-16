import { Redirect } from "expo-router";
// Retain a safe destination for old links; no unfinished game in navigation.
export default function LegacyGameScreen() { return <Redirect href="/(tabs)/questions" />; }
