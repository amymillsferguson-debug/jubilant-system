import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Navbar from './components/Layout/Navbar';
import Dashboard from './components/Dashboard/Dashboard';
import SubmitCEU from './components/Submissions/SubmitCEU';
import SubmissionReview from './components/Admin/SubmissionReview';
import Login from './components/Auth/Login';
import Register from './components/Auth/Register';
import './App.css';

const ProtectedRoute: React.FC<{ element: React.ReactNode }> = ({ element }) => {
  const { token } = useAuthStore();
  return token ? <>{element}</> : <Navigate to="/login" />;
};

const AdminRoute: React.FC<{ element: React.ReactNode }> = ({ element }) => {
  const { token, user } = useAuthStore();
  const isAdmin = user?.role === 'admin' || user?.role === 'manager';
  return token && isAdmin ? <>{element}</> : <Navigate to="/dashboard" />;
};

function App() {
  const { token } = useAuthStore();

  return (
    <Router>
      {token && <Navbar />}
      <div className="app-container">
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected routes */}
          <Route
            path="/dashboard"
            element={<ProtectedRoute element={<Dashboard />} />}
          />
          <Route
            path="/submit-ceu"
            element={<ProtectedRoute element={<SubmitCEU />} />}
          />

          {/* Admin routes */}
          <Route
            path="/admin/submissions"
            element={<AdminRoute element={<SubmissionReview />} />}
          />

          {/* Default redirect */}
          <Route path="/" element={<Navigate to="/dashboard" />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
