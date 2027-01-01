import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { BellButton, OfferBanner } from './components/Alerts';
import Layout, { Guard } from './components/Layout';

const Landing = lazy(() => import('./pages/Landing'));
const AuthPage = lazy(() => import('./pages/Auth'));
const Browse = lazy(() => import('./pages/Browse'));
const ResourcePage = lazy(() => import('./pages/Resource'));
const Me = lazy(() => import('./pages/Me'));
const AlertsPage = lazy(() => import('./pages/AlertsPage'));
const Staff = lazy(() => import('./pages/Staff'));
const Admin = lazy(() => import('./pages/Admin'));
const Profile = lazy(() => import('./pages/Profile'));
const About = lazy(() => import('./pages/About'));
const EdgeCases = lazy(() => import('./pages/EdgeCases'));
const NotFound = lazy(() => import('./pages/NotFound'));

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <Suspense fallback={<div className="min-h-svh bg-night" />}>
            <Landing />
          </Suspense>
        }
      />
      {(['login', 'register'] as const).map((mode) => (
        <Route
          key={mode}
          path={`/${mode}`}
          element={
            <Suspense fallback={<div className="min-h-svh bg-paper" />}>
              <AuthPage key={mode} mode={mode} />
            </Suspense>
          }
        />
      ))}
      <Route element={<Layout header={<BellButton />} banner={<OfferBanner />} />}>
        <Route
          path="/alerts"
          element={
            <Guard>
              <AlertsPage />
            </Guard>
          }
        />
        <Route path="/app" element={<Browse />} />
        <Route path="/about" element={<About />} />
        <Route path="/edge-cases" element={<EdgeCases />} />
        <Route path="/r/:id" element={<ResourcePage />} />
        <Route
          path="/me"
          element={
            <Guard>
              <Me />
            </Guard>
          }
        />
        <Route
          path="/profile"
          element={
            <Guard>
              <Profile />
            </Guard>
          }
        />
        <Route
          path="/staff"
          element={
            <Guard role="staff">
              <Staff />
            </Guard>
          }
        />
        <Route
          path="/admin"
          element={
            <Guard role="admin">
              <Admin />
            </Guard>
          }
        />
        {/* Notification links from the backend. */}
        {['/bookings/:id', '/waitlist'].map((path) => (
          <Route
            key={path}
            path={path}
            element={
              <Guard>
                <Me />
              </Guard>
            }
          />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
