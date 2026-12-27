import { TAB_BAR_SIDE_MARGIN, tabBarMaxWidth } from "../src/components/TabBarFlux";

test("the floating tab bar is exactly as wide as a feed post card, following its side gutter", () => {
  expect(TAB_BAR_SIDE_MARGIN).toBe(14);
  expect(tabBarMaxWidth(390)).toBe(390 - TAB_BAR_SIDE_MARGIN * 2);
  expect(tabBarMaxWidth(430)).toBe(430 - TAB_BAR_SIDE_MARGIN * 2);
  expect(tabBarMaxWidth(768)).toBe(768 - TAB_BAR_SIDE_MARGIN * 2);
  expect(tabBarMaxWidth(320)).toBe(320 - TAB_BAR_SIDE_MARGIN * 2);
});
