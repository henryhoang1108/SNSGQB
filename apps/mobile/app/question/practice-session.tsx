import PracticeSessionScreen from "@/features/practice/PracticeSessionScreen";
import { LecturerSessionView } from "@/features/practice/LecturerSessionView";
import { StudentOnly } from "@/features/practice/StudentOnly";

/** Students answer; a lecturer only reads the set with its statistics and ratings (answers would count toward stats and points). */
export default function Route() {
  return <StudentOnly lecturerView={<LecturerSessionView />}><PracticeSessionScreen /></StudentOnly>;
}
