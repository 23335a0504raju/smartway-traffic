import { Suspense } from 'react';
import { Navigate, Route, BrowserRouter as Router, Routes } from 'react-router-dom';
import { AboutPage } from '../features/about';
import { AnalyticsPage, DashboardPage } from '../features/analytics';
import { AccessGate, ApprovePage, AuthProvider, LoginPage, ProfilePage, UsersPage, useAuth } from '../features/auth';
import { AlertsPage, EmergencyPage, HistoryPage } from '../features/incidents';
import { SimulationPage } from '../features/live-detection';
import { ComparePage, SignalSimPage } from '../features/signals';
import { AnalysisPage } from '../features/videos';
import { ToastProvider } from '../shared/Toast';
import AppLayout from './AppLayout';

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
            <Route path="/compare" element={<Suspense fallback={null}><ComparePage /></Suspense>} />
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
