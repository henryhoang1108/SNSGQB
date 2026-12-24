jest.mock("react", () => ({ ...jest.requireActual("react"), useEffect: jest.fn(), useState: (initial: unknown) => [initial, jest.fn()] }));
jest.mock("react-native", () => ({ Text: "Text", View: "View", Pressable: "Pressable" }));
jest.mock("expo-router", () => ({ Stack: { Screen: "StackScreen" }, router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Eyebrow: "Eyebrow", Icon: "Icon", Brand: "Brand", StudyArtwork: "StudyArtwork" }));
jest.mock("@/components/ReferenceArtwork", () => ({ LeafSprig: "LeafSprig" }));
jest.mock("@/components/SegmentedControl", () => ({ SegmentedControl: "SegmentedControl" }));
jest.mock("../src/features/questionbank/CatalogHero", () => ({ CatalogHero: "CatalogHero" }));
jest.mock("@/components/Chip", () => ({ Chip: "Chip", SearchField: "SearchField" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
let mockRole = "STUDENT";
jest.mock("@/store/auth.store", () => ({ useAuthStore: (selector: any) => selector({ user: { role: mockRole } }) }));
jest.mock("../src/features/questionbank/SubjectTopics", () => ({ SubjectTopics: "SubjectTopics" }));
jest.mock("../src/features/questionbank/components", () => ({ DemoNotice: "DemoNotice", SemesterBadge: "SemesterBadge", CatalogList: "CatalogList", CourseClassCard: "CourseClassCard", SelectedSummary: "SelectedSummary", SubjectCard: "SubjectCard" }));
jest.mock("../src/features/questionbank/ProposalHeading", () => ({ ProposalHeading: "ProposalHeading" }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope", useCourseClassSelection: { getState: jest.fn() } }));
jest.mock("../src/features/questionbank/queries", () => ({ useSubjects: jest.fn(), useEnrolledCourseClasses: jest.fn(), catalogErrorMessage: (error: Error) => error.message }));

import { router, useLocalSearchParams } from "expo-router";
import { useSubjects, useEnrolledCourseClasses } from "../src/features/questionbank/queries";
import SubjectScreen from "../src/features/questionbank/SubjectScreen";
import SelectedClassScreen from "../src/features/questionbank/SelectedClassScreen";
import CatalogScreen from "../src/features/questionbank/CatalogScreen";

function nodes(node: any): any[] {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return [node, ...nodes(node.props?.children)];
}
const courseClass = { course_class_id: 123, subject_id: 7, class_code: "160000", subject_name: "Môn học", can_propose: true };
beforeEach(() => {
  jest.clearAllMocks();
  mockRole = "STUDENT";
  jest.mocked(useLocalSearchParams).mockReturnValue({ subjectId: "7", courseClassId: "123" });
  jest.mocked(useSubjects).mockReturnValue({ data: [{ subject_id: 7, code: "IT4788", name: "Môn học" }] } as any);
  jest.mocked(useEnrolledCourseClasses).mockReturnValue({ data: [courseClass] } as any);
});

test("both roles see the subject's topics and the lecturer enters management for that subject", () => {
  const student = nodes(SubjectScreen());
  expect(student.find(node => node.type === "SubjectTopics")?.props.subjectId).toBe(7);
  expect(student.some(node => node.props?.title === "Quản lý chủ đề")).toBe(false);
  mockRole = "LECTURER";
  nodes(SubjectScreen()).find(node => node.props?.title === "Quản lý chủ đề").props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/question/manage-topics", params: { subjectId: "7" } });
});

test("subject videos use the verified subject ID and keep the class entry", () => {
  const buttons = nodes(SubjectScreen()).filter(node => node.type === "AppButton");
  buttons.find(node => node.props.title === "Video bài giảng").props.onPress();
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/social/videos", params: { subjectId: "7" } });
  buttons.find(node => node.props.title === "Lớp học phần của tôi").props.onPress();
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/question/classes", params: { subjectId: "7" } });
});

test("selected class opens videos by subject, never by course-class ID", () => {
  const buttons = nodes(SelectedClassScreen()).filter(node => node.type === "AppButton");
  buttons.find(node => node.props.title === "Video môn học").props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/social/videos", params: { subjectId: "7" } });
  const propose = buttons.find(node => node.props.title === "Đề xuất câu hỏi"); expect(propose.props.disabled).toBe(false); propose.props.onPress();
  expect(router.push).toHaveBeenLastCalledWith("/question/propose");
});

test("video access does not depend on permission to propose questions", () => {
  jest.mocked(useEnrolledCourseClasses).mockReturnValue({ data: [{ ...courseClass, can_propose: false }] } as any);
  const buttons = nodes(SelectedClassScreen()).filter(node => node.type === "AppButton");
  expect(buttons.find(node => node.props.title === "Đề xuất câu hỏi").props.disabled).toBe(true);
  const video = buttons.find(node => node.props.title === "Video môn học"); expect(video.props.disabled).not.toBe(true); video.props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/social/videos", params: { subjectId: "7" } });
});

test("a class without a subject ID cannot invent a video filter", () => {
  jest.mocked(useEnrolledCourseClasses).mockReturnValue({ data: [{ ...courseClass, subject_id: undefined }] } as any);
  expect(nodes(SelectedClassScreen()).some(node => node.props?.title === "Video môn học")).toBe(false);
});

test("unavailable or invalid subjects/classes do not expose video navigation", () => {
  for (const query of [{ data: [] }, { data: [courseClass], error: new Error("Offline") }, { isPending: true }]) {
    jest.mocked(useSubjects).mockReturnValue(query as any); jest.mocked(useEnrolledCourseClasses).mockReturnValue(query as any);
    expect(nodes(SubjectScreen()).some(node => node.props?.title === "Video bài giảng")).toBe(false);
    expect(nodes(SelectedClassScreen()).some(node => node.props?.title === "Video môn học")).toBe(false);
  }
  jest.mocked(useLocalSearchParams).mockReturnValue({ subjectId: "invalid", courseClassId: "invalid" });
  expect(nodes(SubjectScreen()).some(node => node.props?.title === "Video bài giảng")).toBe(false);
  expect(nodes(SelectedClassScreen()).some(node => node.props?.title === "Video môn học")).toBe(false);
});

test("the learning catalog also opens the existing video library", () => {
  const catalog = CatalogScreen();
  const link = nodes(catalog.props.header).find(node => node.props?.accessibilityLabel === "Video");
  link.props.onPress(); expect(router.push).toHaveBeenCalledWith("/social/videos");
});

test("the teaching management entry is visible only to lecturers", () => {
  const entry = () => nodes(CatalogScreen().props.header).find(node => node.props?.accessibilityLabel === "Quản lý lớp học phần");
  expect(entry()).toBeUndefined();
  mockRole = "LECTURER";
  entry().props.onPress();
  expect(router.push).toHaveBeenCalledWith("/question/course-classes");
});

test("students get practice, proposals and their classes; lecturers get review, without student-only tiles", () => {
  const labels = () => nodes(CatalogScreen().props.header).map(node => node.props?.accessibilityLabel).filter(Boolean);
  mockRole = "STUDENT";
  expect(labels()).toContain("Luyện tập"); expect(labels()).toContain("Đề xuất"); expect(labels()).not.toContain("Đề thi");
  mockRole = "LECTURER";
  expect(labels()).not.toContain("Luyện tập"); expect(labels()).not.toContain("Đề xuất"); expect(labels()).not.toContain("Đề thi");
  expect(nodes(CatalogScreen().props.header).some(node => node.props?.title === "Danh mục: Lớp của tôi")).toBe(false);
  expect(labels()).toContain("Xét duyệt câu hỏi");
});
