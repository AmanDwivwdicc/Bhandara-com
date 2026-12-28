import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { Layout } from '@/components/layout/Layout';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AuthProvider } from '@/context/AuthProvider';
import { queryClient } from '@/lib/queryClient';
import { AddEventPage } from '@/pages/AddEventPage';
import { EditEventPage } from '@/pages/EditEventPage';
import { EventDetailsPage } from '@/pages/EventDetailsPage';
import { ExplorePage } from '@/pages/ExplorePage';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { MyEventsPage } from '@/pages/MyEventsPage';
import { NearbyAlertsPage } from '@/pages/NearbyAlertsPage';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RegisterPage } from '@/pages/RegisterPage';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<LandingPage />} />
              <Route path="explore" element={<ExplorePage />} />
              <Route path="events/:id" element={<EventDetailsPage />} />
              <Route
                path="events/:id/edit"
                element={
                  <ProtectedRoute>
                    <EditEventPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="add"
                element={
                  <ProtectedRoute>
                    <AddEventPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-events"
                element={
                  <ProtectedRoute>
                    <MyEventsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="leaderboard" element={<LeaderboardPage />} />
              <Route
                path="nearby-alerts"
                element={
                  <ProtectedRoute>
                    <NearbyAlertsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
          <AuthDialog />
          <Toaster position="top-center" offset={16} mobileOffset={12} richColors closeButton />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
