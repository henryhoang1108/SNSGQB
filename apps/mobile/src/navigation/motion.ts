import { useReducedMotionPreference } from "@/components/design";

export const stackBackOptions = { headerBackButtonDisplayMode: "minimal" as const };

export function useStackMotionOptions() {
  const reduced = useReducedMotionPreference();
  return { ...stackBackOptions, animation: reduced ? "none" as const : "slide_from_right" as const, animationDuration: 260 };
}
