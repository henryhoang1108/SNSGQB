import { useReducedMotionPreference } from "@/components/design";

export function useStackMotionOptions() {
  const reduced = useReducedMotionPreference();
  return { animation: reduced ? "none" as const : "slide_from_right" as const, animationDuration: 260 };
}
