import { BrowserRouter, Link, Route, Routes } from "react-router-dom";

import { colors } from "@/theme/colors";

function Dashboard() {
  return <h2 style={{ color: colors.textPrimary }}>Tổng quan</h2>;
}

function Placeholder({ title }: { title: string }) {
  return <h2 style={{ color: colors.textPrimary }}>{title}</h2>;
}

export default function App() {
  return (
    <BrowserRouter>
      <div style={{ display: "flex", minHeight: "100vh", background: colors.background }}>
        <nav
          style={{
            width: 220,
            padding: 16,
            background: colors.surface,
            borderRight: `1px solid ${colors.border}`,
          }}>
          <div style={{ fontWeight: 700, color: colors.primary, marginBottom: 16 }}>SQB Admin</div>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
            <li><Link to="/">Tổng quan</Link></li>
            <li><Link to="/users">Người dùng</Link></li>
            <li><Link to="/subjects">Môn học</Link></li>
            <li><Link to="/semesters">Học kỳ</Link></li>
            <li><Link to="/course-classes">Lớp học phần</Link></li>
            <li><Link to="/badges">Huy hiệu</Link></li>
            <li><Link to="/reports">Báo cáo vi phạm</Link></li>
            <li><Link to="/ai-chat">AI Chat</Link></li>
          </ul>
        </nav>

        <main style={{ flex: 1, padding: 24 }}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/users" element={<Placeholder title="Quản lý người dùng" />} />
            <Route path="/subjects" element={<Placeholder title="Quản lý môn học" />} />
            <Route path="/semesters" element={<Placeholder title="Quản lý học kỳ" />} />
            <Route path="/course-classes" element={<Placeholder title="Lớp học phần" />} />
            <Route path="/badges" element={<Placeholder title="Huy hiệu" />} />
            <Route path="/reports" element={<Placeholder title="Báo cáo vi phạm" />} />
            <Route path="/ai-chat" element={<Placeholder title="AI Chat" />} />
            <Route path="*" element={<Placeholder title="Không tìm thấy trang" />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
