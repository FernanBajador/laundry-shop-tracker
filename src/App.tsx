import { useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';
import { ToastProvider } from './components/ui/ToastProvider';
import ProtectedRoute from './components/ProtectedRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AdminDashboard from './pages/AdminDashboard';
import AdminOrdersPage from './pages/AdminOrdersPage';
import AdminServicesPage from './pages/AdminServicesPage';
import CustomerDashboard from './pages/CustomerDashboard';
import CustomerBookingPage from './pages/CustomerBookingPage';
import OrderDetailPage from './pages/OrderDetailPage';
import ProfilePage from './pages/ProfilePage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import NotFoundPage from './pages/NotFoundPage';

function GuestExitListener() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isGuest, exitGuestMode } = useAuth();

  useEffect(() => {
    const state = location.state as { exitGuest?: boolean } | null;
    if (state?.exitGuest) {
      if (isGuest) {
        exitGuestMode();
      }
      navigate(`${location.pathname}${location.search}${location.hash}`, {
        replace: true,
        state: null,
      });
    }
  }, [
    exitGuestMode,
    isGuest,
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

  return null;
}

export default function App() {
  const { theme } = useTheme();

  return (
    <ToastProvider>
      <AuthProvider>
        <GuestExitListener />
        {/* Ambient Mesh Layer: visionOS Vibrant Orbs (Glass) & Subtle Obsidian Depth (Dark) */}
        {theme === 'glass' && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
          >
            <div
              className="absolute -top-36 left-[4%] h-[580px] w-[580px] rounded-full opacity-35 blur-3xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(56, 189, 248, 0.42) 0%, rgba(0, 122, 255, 0.18) 55%, transparent 75%)',
              }}
            />
            <div
              className="absolute top-[18%] right-[-8%] h-[620px] w-[620px] rounded-full opacity-35 blur-3xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(129, 140, 248, 0.36) 0%, rgba(99, 102, 241, 0.16) 55%, transparent 75%)',
              }}
            />
            <div
              className="absolute -bottom-36 left-[24%] h-[520px] w-[660px] rounded-full opacity-35 blur-3xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(255, 255, 255, 0.95) 0%, rgba(226, 232, 240, 0.55) 55%, transparent 75%)',
              }}
            />
            <div
              className="absolute bottom-[10%] right-[16%] h-[440px] w-[440px] rounded-full opacity-35 blur-3xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(14, 165, 233, 0.30) 0%, rgba(0, 122, 255, 0.12) 55%, transparent 75%)',
              }}
            />
          </div>
        )}

        {theme === 'dark' && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
          >
            <div
              className="absolute -top-40 left-[8%] h-[540px] w-[540px] rounded-full blur-3xl"
              style={{ background: 'rgba(10, 132, 255, 0.08)' }}
            />
            <div
              className="absolute top-[24%] right-[-10%] h-[580px] w-[580px] rounded-full blur-3xl"
              style={{ background: 'rgba(99, 102, 241, 0.06)' }}
            />
            <div
              className="absolute -bottom-40 left-[30%] h-[460px] w-[580px] rounded-full blur-3xl"
              style={{ background: 'rgba(15, 23, 42, 0.65)' }}
            />
          </div>
        )}

        <div className="relative z-10 min-h-screen">
          <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/services"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminServicesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer"
          element={
            <ProtectedRoute allowedRoles={['customer']} allowGuest>
              <CustomerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/book"
          element={
            <ProtectedRoute allowedRoles={['customer']} allowGuest>
              <CustomerBookingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <ProtectedRoute allowedRoles={['customer', 'admin']} allowGuest>
              <OrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={['customer', 'admin']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </AuthProvider>
    </ToastProvider>
  );
}
