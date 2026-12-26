import { router } from "expo-router";
import { AppButton } from "@/components/ui";
import type { HelpTopicId } from "./content";

/** "?" in the header of harder screens: opens Trợ giúp on that screen's topic. */
export function HelpButton({ topic }: { topic: HelpTopicId }) {
  return <AppButton compact iconOnly icon="info" title="Trợ giúp cho màn này" variant="ghost"
    onPress={() => router.push({ pathname: "/help", params: { topic } })} />;
}
/** Header option for a stack screen: `options={{ title, ...helpHeader("proposal") }}`. */
export const helpHeader = (topic: HelpTopicId) => ({ headerRight: () => <HelpButton topic={topic} /> });
