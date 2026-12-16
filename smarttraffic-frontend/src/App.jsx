import { Suspense, lazy } from 'react';
import { Navigate, Route, BrowserRouter as Router, Routes } from 'react-router-dom';
import AccessGate from './components/Common/AccessGate';
import { ToastProvider } from './components/Common/Toast';
import AppLayout from './components/Layout/AppLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import AboutPage from './pages/AboutPage';
import AlertsPage from './pages/AlertsPage';
import AnalysisPage from './pages/AnalysisPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ApprovePage from './pages/ApprovePage';
import DashboardPage from './pages/DashboardPage';
import EmergencyPage from './pages/EmergencyPage';
import HistoryPage from './pages/HistoryPage';
import LoginPage from './pages/LoginPage';
import ProfilePage from './pages/ProfilePage';
import SimulationPage from './pages/SimulationPage';
import UsersPage from './pages/UsersPage';

// loaded on demand: the 3D library is large
const SignalSimPage = lazy(() => import('./pages/SignalSimPage'));

const ProtectedLayout = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <AccessGate><AppLayout /></AccessGate>;
};

const App = () => (
  <Router>
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/approve" element={<ApprovePage />} />
          <Route element={<ProtectedLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/simulation" element={<SimulationPage />} />
            <Route path="/signals" element={<Suspense fallback={null}><SignalSimPage /></Suspense>} />
            <Route path="/emergency" element={<EmergencyPage />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/analysis" element={<AnalysisPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </ToastProvider>
    </AuthProvider>
  </Router>
);

export default App;
