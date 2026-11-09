import { courseClassesSchema, filterCourseClasses, filterSubjects, routeId, subjectsSchema } from "../src/features/questionbank/model";

const subjects = [{ subject_id: 10, code: "IT01", name: "Đại cương lập trình" }, { subject_id: 20, code: "IT02", name: "Cơ sở dữ liệu" }];
const classes = [
  { course_class_id: 1, class_code: "L001", subject_id: 10, subject_code: "IT01", subject_name: subjects[0]!.name, semester_id: 1, semester_name: "Học kỳ A", active_semester: true, can_propose: true },
  { course_class_id: 2, class_code: "L002", subject_id: 20, subject_code: "IT02", subject_name: subjects[1]!.name, semester_id: 2, semester_name: "Học kỳ B", active_semester: false, can_propose: false },
];
test("maps the documented list DTOs and preserves current and historical class eligibility", () => {
  expect(subjectsSchema.parse(subjects)).toEqual(subjects);
  expect(courseClassesSchema.parse(classes)).toEqual(classes);
  expect(courseClassesSchema.parse(classes)[1]?.can_propose).toBe(false);
});
test("accepts empty arrays and optional DTO fields without inventing display data", () => {
  expect(subjectsSchema.parse([])).toEqual([]);
  expect(courseClassesSchema.parse([])).toEqual([]);
  expect(subjectsSchema.parse([{ subject_id: 10 }])).toEqual([{ subject_id: 10 }]);
  expect(courseClassesSchema.parse([{ course_class_id: 1, active_semester: true }])[0]?.can_propose).toBeUndefined();
});
test("rejects a cursor wrapper, null lists and wrong property types", () => {
  expect(subjectsSchema.safeParse({ items: subjects }).success).toBe(false);
  expect(subjectsSchema.safeParse(null).success).toBe(false);
  expect(courseClassesSchema.safeParse([{ course_class_id: "1" }]).success).toBe(false);
  expect(courseClassesSchema.safeParse([{ can_propose: "true" }]).success).toBe(false);
});
test("search supports Vietnamese accents, đ, case, whitespace and subject codes", () => {
  expect(filterSubjects(subjects, " DAI   CUONG ")).toEqual([subjects[0]]);
  expect(filterSubjects(subjects, "lập trình")).toEqual([subjects[0]]);
  expect(filterSubjects(subjects, "it02")).toEqual([subjects[1]]);
  expect(filterSubjects(subjects, "  ")).toEqual(subjects);
  expect(filterSubjects(subjects, "not found")).toEqual([]);
});
test("class filtering uses the real subject ID and can search semester or class code", () => {
  expect(filterCourseClasses(classes, "", 10)).toEqual([classes[0]]);
  expect(filterCourseClasses(classes, "hoc ky b")).toEqual([classes[1]]);
  expect(filterCourseClasses(classes, "l002")).toEqual([classes[1]]);
  expect(filterCourseClasses(classes, "l002", 10)).toEqual([]);
  expect(filterCourseClasses(classes, "")).toHaveLength(2);
});
test("search is safe for partial DTOs and does not mutate the loaded list", () => {
  expect(filterSubjects([{}], "code")).toEqual([]);
  expect(filterCourseClasses([{}], "")).toEqual([{}]);
  filterSubjects(subjects, "it01");
  expect(subjects).toHaveLength(2);
});
test("route IDs reject missing, repeated, negative and unsafe numeric input", () => {
  expect(routeId("12")).toBe(12);
  for (const value of [undefined, ["1", "2"], "-1", "0", "NaN", "1e3", "9007199254740993"]) expect(routeId(value)).toBeNull();
});
