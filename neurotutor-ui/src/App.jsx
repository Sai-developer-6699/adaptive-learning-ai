import React from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Login from "./pages/auth/Login";
import Register from "./pages/Register";
import StudentHome from "./pages/dashboard/StudentHome"; // New Dashboard
import Dashboard from "./pages/Dashboard"; // Legacy
import MinimalDashboard from "./pages/MinimalDashboard"; // Learning engine
import ReviewMode from "./pages/ReviewMode";
import Landing from "./pages/Landing";
import ErrorBoundary from "./components/ErrorBoundary";
import HubDashboard from "./pages/HubDashboard"; // NEW: Unified hub

// ── AI Interview Module (isolated — does not touch existing pages) ──
import InterviewLobby from "./interview/pages/InterviewLobby";
import InterviewRoom from "./interview/pages/InterviewRoom";

// ── Alumni Hub Module ──
import AlumniConnect from "./alumni/pages/AlumniConnect";
import AlumniPortal from "./alumni/pages/AlumniPortal";

// ── Teacher / Faculty & Admin Portals ──
import TeacherPortal from "./pages/teacher/TeacherPortal";
import AdminConsole from "./pages/admin/AdminConsole";
import SetupAccount from "./pages/auth/SetupAccount";

const getHomeRoute = (user) => {
  if (!user) return "/login";
  if (user.is_superuser) return "/admin-console";
  if (user.effective_role === "teacher" || user.role === "teacher" || user.is_staff) {
    return "/teacher";
  }
  if (user.effective_role === "alumni" || user.role === "alumni") {
    return "/mentor";
  }
  return "/dashboard";
};

// Protected Route Wrapper
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) return <div>Loading...</div>;
  if (!user) return <Navigate to="/login" />;

  return children;
};

// Public Route Wrapper (user logged in -> role home)
const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) return <div>Loading...</div>;
  if (user) return <Navigate to={getHomeRoute(user)} />;

  return children;
};

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Router>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicRoute>
                  <Login />
                </PublicRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicRoute>
                  <Register />
                </PublicRoute>
              }
            />
            <Route path="/setup-account" element={<SetupAccount />} />
            <Route path="/" element={<Landing />} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <HubDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/learn"
              element={
                <ProtectedRoute>
                  <MinimalDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/learn/:courseId"
              element={
                <ProtectedRoute>
                  <MinimalDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/practice/:questionId"
              element={
                <ProtectedRoute>
                  <MinimalDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/legacy-dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/review"
              element={
                <ProtectedRoute>
                  <ReviewMode />
                </ProtectedRoute>
              }
            />
            {/* ── AI Interview Module ── */}
            <Route
              path="/interview"
              element={
                <ProtectedRoute>
                  <InterviewLobby />
                </ProtectedRoute>
              }
            />
            <Route
              path="/interview/room"
              element={
                <ProtectedRoute>
                  <InterviewRoom />
                </ProtectedRoute>
              }
            />
            {/* ── Alumni Hub Module ── */}
            <Route
              path="/alumni"
              element={
                <ProtectedRoute>
                  <AlumniConnect />
                </ProtectedRoute>
              }
            />
            <Route
              path="/mentor"
              element={
                <ProtectedRoute>
                  <AlumniPortal />
                </ProtectedRoute>
              }
            />
            {/* ── Teacher / Faculty & Admin Portals ── */}
            <Route
              path="/teacher"
              element={
                <ProtectedRoute>
                  <TeacherPortal />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin-console"
              element={
                <ProtectedRoute>
                  <AdminConsole />
                </ProtectedRoute>
              }
            />
          </Routes>
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
