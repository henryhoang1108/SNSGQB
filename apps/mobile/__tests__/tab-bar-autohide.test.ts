import { tabBarDirection } from "../src/components/TabBarAutoHide";

test("the tab bar hides while scrolling down and returns on scrolling up, like Facebook", () => {
  expect(tabBarDirection(400, 300, 700, 5000)).toBe("hide");
  expect(tabBarDirection(380, 400, 700, 5000)).toBe("show");
});
test("it always shows near the top and ignores tiny moves and the bounce at the end", () => {
  expect(tabBarDirection(30, 200, 700, 5000)).toBe("show");
  expect(tabBarDirection(404, 400, 700, 5000)).toBeNull();
  expect(tabBarDirection(4300, 4400, 700, 5000)).toBeNull();
});
