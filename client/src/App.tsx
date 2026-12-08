import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute, AdminRoute } from './components/ProtectedRoute';
import { RouteSeoManager } from './components/SeoHead';
import { LandingPage } from './pages/LandingPage';

const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const HowItWorksPage = lazy(() =>
  import('./pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage }))
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const RegisterItemPage = lazy(() =>
  import('./pages/RegisterItemPage').then((m) => ({ default: m.RegisterItemPage }))
);
const ReportLostPage = lazy(() =>
  import('./pages/ReportLostPage').then((m) => ({ default: m.ReportLostPage }))
);
const ReportFoundPage = lazy(() =>
  import('./pages/ReportFoundPage').then((m) => ({ default: m.ReportFoundPage }))
);
const LostItemsListingPage = lazy(() =>
  import('./pages/LostItemsListingPage').then((m) => ({ default: m.LostItemsListingPage }))
);
const FoundItemsListingPage = lazy(() =>
  import('./pages/FoundItemsListingPage').then((m) => ({ default: m.FoundItemsListingPage }))
);
const MatchInvestigationPage = lazy(() =>
  import('./pages/MatchInvestigationPage').then((m) => ({ default: m.MatchInvestigationPage }))
);
const OwnershipVerificationPage = lazy(() =>
  import('./pages/OwnershipVerificationPage').then((m) => ({
    default: m.OwnershipVerificationPage,
  }))
);
const ItemDetailsPage = lazy(() =>
  import('./pages/ItemDetailsPage').then((m) => ({ default: m.ItemDetailsPage }))
);
const MyReportsPage = lazy(() =>
  import('./pages/MyReportsPage').then((m) => ({ default: m.MyReportsPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const ProfileSettingsPage = lazy(() =>
  import('./pages/ProfileSettingsPage').then((m) => ({ default: m.ProfileSettingsPage }))
);
const RecoveryStatusPage = lazy(() =>
  import('./pages/RecoveryStatusPage').then((m) => ({ default: m.RecoveryStatusPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminReportsAnalyticsPage = lazy(() =>
  import('./pages/AdminReportsAnalyticsPage').then((m) => ({
    default: m.AdminReportsAnalyticsPage,
  }))
);
const AdminReviewQueuePage = lazy(() =>
  import('./pages/AdminReviewQueuePage').then((m) => ({ default: m.AdminReviewQueuePage }))
);
const AdminEventsLocationsPage = lazy(() =>
  import('./pages/AdminEventsLocationsPage').then((m) => ({
    default: m.AdminEventsLocationsPage,
  }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs font-medium text-slate-500">
      Loading Findora…
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RouteSeoManager />
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            {/* Public Pages */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Protected User Workspace & Workflows */}
            <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/register-item" element={<ProtectedRoute><RegisterItemPage /></ProtectedRoute>} />
            <Route path="/report-lost" element={<ProtectedRoute><ReportLostPage /></ProtectedRoute>} />
            <Route path="/report-found" element={<ProtectedRoute><ReportFoundPage /></ProtectedRoute>} />
            <Route path="/lost-items" element={<ProtectedRoute><LostItemsListingPage /></ProtectedRoute>} />
            <Route path="/found-items" element={<ProtectedRoute><FoundItemsListingPage /></ProtectedRoute>} />
            <Route path="/investigations" element={<ProtectedRoute><MatchInvestigationPage /></ProtectedRoute>} />
            <Route path="/verification/:matchId" element={<ProtectedRoute><OwnershipVerificationPage /></ProtectedRoute>} />
            <Route path="/items/:id" element={<ProtectedRoute><ItemDetailsPage /></ProtectedRoute>} />
            <Route path="/my-reports" element={<ProtectedRoute><MyReportsPage /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><ProfileSettingsPage /></ProtectedRoute>} />
            <Route path="/recovery" element={<ProtectedRoute><RecoveryStatusPage /></ProtectedRoute>} />

            {/* Protected Admin UI */}
            <Route path="/admin" element={<AdminRoute><AdminDashboardPage /></AdminRoute>} />
            <Route path="/admin/users" element={<AdminRoute><AdminUsersPage /></AdminRoute>} />
            <Route path="/admin/reports" element={<AdminRoute><AdminReportsAnalyticsPage /></AdminRoute>} />
            <Route path="/admin/reviews" element={<AdminRoute><AdminReviewQueuePage /></AdminRoute>} />
            <Route path="/admin/events-locations" element={<AdminRoute><AdminEventsLocationsPage /></AdminRoute>} />

            {/* Fallback */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
