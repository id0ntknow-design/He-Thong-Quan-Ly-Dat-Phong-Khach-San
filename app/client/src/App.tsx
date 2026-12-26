import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { ToastProvider } from './components/ui/Toast.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage.tsx';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage.tsx';
import { AdminCatalogPage } from './pages/admin/AdminCatalogPage.tsx';
import { AdminHotelsPage } from './pages/admin/AdminHotelsPage.tsx';
import { AdminUsersPage } from './pages/admin/AdminUsersPage.tsx';
import { HotelDetailPage } from './pages/customer/HotelDetailPage.tsx';
import { MyBookingsPage } from './pages/customer/MyBookingsPage.tsx';
import { SearchPage } from './pages/customer/SearchPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { PartnerHotelsPage } from './pages/partner/PartnerHotelsPage.tsx';
import { PartnerReceptionPage } from './pages/partner/PartnerReceptionPage.tsx';
import { PartnerReportsPage } from './pages/partner/PartnerReportsPage.tsx';

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Navigate to="/search" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/hotels/:id" element={<HotelDetailPage />} />

            {/* Role 1: CUSTOMER */}
            <Route
              path="/bookings"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <MyBookingsPage />
                </ProtectedRoute>
              }
            />

            {/* Role 2: PARTNER */}
            <Route
              path="/partner/reception"
              element={
                <ProtectedRoute allowedRoles={['PARTNER']}>
                  <PartnerReceptionPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/partner/hotels"
              element={
                <ProtectedRoute allowedRoles={['PARTNER']}>
                  <PartnerHotelsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/partner/reports"
              element={
                <ProtectedRoute allowedRoles={['PARTNER']}>
                  <PartnerReportsPage />
                </ProtectedRoute>
              }
            />

            {/* Role 3: ADMIN */}
            <Route
              path="/admin/hotels"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminHotelsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/catalog"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminCatalogPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminAuditLogsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/analytics"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/search" replace />} />
          </Routes>
        </Layout>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
export default App;
