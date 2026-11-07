import { Slot } from "expo-router";
import { LecturerOnly, ProtectedLayout } from "@/components/Access";

export default function ExamLayout() {
  return <ProtectedLayout><LecturerOnly><Slot /></LecturerOnly></ProtectedLayout>;
}
