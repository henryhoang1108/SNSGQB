import PracticeEntryScreen from "@/features/practice/PracticeEntryScreen";
import { StudentOnly } from "@/features/practice/StudentOnly";

/** Practice is for students: a lecturer's answers would count toward question stats and points. */
export default function Route() {
  return <StudentOnly><PracticeEntryScreen /></StudentOnly>;
}
