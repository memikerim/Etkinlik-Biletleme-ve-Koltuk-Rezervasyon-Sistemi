import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PageSkeleton } from './components/States';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/PasswordPages';
import { SessionExpiredPage, UnauthorizedPage } from './pages/StatusPages';
import {
  FavoritesPage,
  MyReservationsPage,
  MyTicketsPage,
  NotificationsPage,
} from './pages/UserAccountPages';

const EventsPage = lazy(() => import('./pages/EventsPage'));
const EventDetailPage = lazy(() => import('./pages/EventDetailPage'));
const SeatSelectionPage = lazy(() => import('./pages/SeatSelectionPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const OrganizerDashboardPage = lazy(() => import('./pages/OrganizerDashboardPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const TicketVerifyPage = lazy(() => import('./pages/TicketVerifyPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Suspense fallback={<div className="mx-auto max-w-7xl p-6"><PageSkeleton /></div>}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<EventsPage />} />
                <Route path="/events/:id" element={<EventDetailPage />} />
                <Route path="/sessions/:sessionId/seats" element={<SeatSelectionPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/unauthorized" element={<UnauthorizedPage />} />
                <Route path="/session-expired" element={<SessionExpiredPage />} />
                <Route path="/tickets/verify/:code" element={<TicketVerifyPage />} />

                <Route element={<ProtectedRoute />}>
                  <Route path="/my-tickets" element={<MyTicketsPage />} />
                  <Route path="/my-reservations" element={<MyReservationsPage />} />
                  <Route path="/favorites" element={<FavoritesPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={['Organizer', 'Admin']} />}>
                  <Route path="/organizer" element={<OrganizerDashboardPage />} />
                </Route>

                <Route element={<ProtectedRoute allowedRoles={['Admin']} />}>
                  <Route path="/admin" element={<AdminDashboardPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
