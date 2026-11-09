import type { CourseClass, Subject } from "./model";

// Explicit preview fixtures, never used as a fallback when a live request fails.
export function demoSubjects(): Subject[] {
  return [
    { subject_id: 101, code: "DEMO-CS01", name: "Cấu trúc dữ liệu và giải thuật" },
    { subject_id: 102, code: "DEMO-MB01", name: "Phát triển ứng dụng di động" },
    { subject_id: 103, code: "DEMO-DB01", name: "Cơ sở dữ liệu" },
    { subject_id: 104, code: "DEMO-NW01", name: "Mạng máy tính" },
  ];
}
export function demoCourseClasses(): CourseClass[] {
  return [
    { course_class_id: 9001, class_code: "DEMO-L01", subject_id: 101, subject_code: "DEMO-CS01",
      subject_name: "Cấu trúc dữ liệu và giải thuật", semester_id: 501, semester_name: "Học kỳ demo hiện tại", active_semester: true, can_propose: true },
    { course_class_id: 9002, class_code: "DEMO-L02", subject_id: 102, subject_code: "DEMO-MB01",
      subject_name: "Phát triển ứng dụng di động", semester_id: 501, semester_name: "Học kỳ demo hiện tại", active_semester: true, can_propose: true },
    { course_class_id: 9003, class_code: "DEMO-L03", subject_id: 103, subject_code: "DEMO-DB01",
      subject_name: "Cơ sở dữ liệu", semester_id: 500, semester_name: "Học kỳ demo trước", active_semester: false, can_propose: false },
  ];
}
