import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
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

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        {/* Fixed Subtle Ambient Mesh Gradient Behind #F5F5F7 Canvas */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
        >
          <div
            className="absolute -top-32 left-[8%] h-[520px] w-[520px] rounded-full blur-3xl"
            style={{ background: 'rgba(0, 122, 255, 0.08)' }}
          />
          <div
            className="absolute top-[22%] right-[-6%] h-[560px] w-[560px] rounded-full blur-3xl"
            style={{ background: 'rgba(99, 102, 241, 0.06)' }}
          />
          <div
            className="absolute -bottom-36 left-[28%] h-[500px] w-[620px] rounded-full blur-3xl"
            style={{ background: 'rgba(255, 252, 245, 0.9)' }}
          />
          <div
            className="absolute bottom-[12%] right-[18%] h-[380px] w-[380px] rounded-full blur-3xl"
            style={{ background: 'rgba(0, 122, 255, 0.05)' }}
          />
        </div>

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
            <ProtectedRoute allowedRoles={['customer']}>
              <CustomerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/book"
          element={
            <ProtectedRoute allowedRoles={['customer']}>
              <CustomerBookingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <ProtectedRoute allowedRoles={['customer', 'admin']}>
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
