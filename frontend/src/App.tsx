import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { I18nProvider } from './context/I18nContext.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { AppLayout } from './components/layout/AppLayout.tsx';
import { RouteLoader } from './components/common/RouteLoader.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { AccessDenied } from './pages/AccessDenied.tsx';

import { LandingPage } from './pages/LandingPage.tsx';

const LoginPage = lazy(() =>
  import('./pages/LoginPage.tsx').then((m) => ({ default: m.LoginPage }))
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage.tsx').then((m) => ({ default: m.SignupPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.tsx').then((m) => ({ default: m.DashboardPage }))
);
const CasesPage = lazy(() =>
  import('./pages/CasesPage.tsx').then((m) => ({ default: m.CasesPage }))
);
const CaseDetailPage = lazy(() =>
  import('./pages/CaseDetailPage.tsx').then((m) => ({ default: m.CaseDetailPage }))
);
const FamilyStatusView = lazy(() =>
  import('./pages/FamilyStatusView.tsx').then((m) => ({ default: m.FamilyStatusView }))
);
const FamilyReportPage = lazy(() =>
  import('./pages/FamilyReportPage.tsx').then((m) => ({ default: m.FamilyReportPage }))
);
const FoundReportPage = lazy(() =>
  import('./pages/FoundReportPage.tsx').then((m) => ({ default: m.FoundReportPage }))
);
const HospitalReportPage = lazy(() =>
  import('./pages/HospitalReportPage.tsx').then((m) => ({ default: m.HospitalReportPage }))
);
const HospitalHubPage = lazy(() =>
  import('./pages/HospitalHubPage.tsx').then((m) => ({ default: m.HospitalHubPage }))
);
const ReviewPage = lazy(() =>
  import('./pages/ReviewPage.tsx').then((m) => ({ default: m.ReviewPage }))
);
const VoiceIntakePage = lazy(() =>
  import('./pages/VoiceIntakePage.tsx').then((m) => ({ default: m.VoiceIntakePage }))
);
const DossierPage = lazy(() =>
  import('./pages/DossierPage.tsx').then((m) => ({ default: m.DossierPage }))
);

const DisastersHubPage = lazy(() =>
  import('./pages/DisastersHubPage.tsx').then((m) => ({ default: m.DisastersHubPage }))
);
const VolunteerHubPage = lazy(() =>
  import('./pages/VolunteerHubPage.tsx').then((m) => ({ default: m.VolunteerHubPage }))
);
const NgoOpsPage = lazy(() =>
  import('./pages/NgoOpsPage.tsx').then((m) => ({ default: m.NgoOpsPage }))
);
const CommandCenterPage = lazy(() =>
  import('./pages/CommandCenterPage.tsx').then((m) => ({ default: m.CommandCenterPage }))
);
const CsrImpactPage = lazy(() =>
  import('./pages/CsrImpactPage.tsx').then((m) => ({ default: m.CsrImpactPage }))
);
const VolunteerReportBridgePage = lazy(() =>
  import('./pages/VolunteerReportBridgePage.tsx').then((m) => ({
    default: m.VolunteerReportBridgePage,
  }))
);

const LazyFallback: React.FC = () => <RouteLoader />;

const NotFoundView: React.FC = () => (
  <div className="max-w-lg mx-auto my-12 bg-white border border-[#dadcd2] rounded-2xl p-6 shadow-card text-center space-y-3 font-body">
    <h1 className="text-[22px] font-semibold text-[#141812]">Page Not Found</h1>
    <p className="text-[13px] text-[#586056]">
      The requested route is not active in Suraksha. Choose an operational hub below to continue.
    </p>
    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
      <Link
        to="/"
        className="px-3.5 py-2 rounded-lg bg-[#1d3310] text-white text-[13px] font-medium hover:bg-[#284417] transition-colors"
      >
        Return Home
      </Link>
      <Link
        to="/cases"
        className="px-3.5 py-2 rounded-lg bg-white border border-[#bfc3b6] text-[#141812] text-[13px] font-medium hover:bg-[#f0efe8] transition-colors"
      >
        Case Directory
      </Link>
    </div>
  </div>
);

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter>
          <Routes>
          <Route element={<AppLayout />}>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route
              path="/login"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <LoginPage />
                </Suspense>
              }
            />
            <Route
              path="/signup"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <SignupPage />
                </Suspense>
              }
            />
            <Route
              path="/cases"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <CasesPage />
                </Suspense>
              }
            />
            <Route
              path="/cases/:id"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <CaseDetailPage />
                </Suspense>
              }
            />
            <Route
              path="/cases/:id/status"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <FamilyStatusView />
                </Suspense>
              }
            />

            {/* Unified Ecosystem Hubs (Phase 1 Functional Entry Points) */}
            <Route
              path="/disasters"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <DisastersHubPage />
                </Suspense>
              }
            />
            <Route
              path="/volunteer"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <VolunteerHubPage />
                </Suspense>
              }
            />
            <Route
              path="/ngo"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <NgoOpsPage />
                </Suspense>
              }
            />
            <Route
              path="/hospital"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <HospitalHubPage />
                </Suspense>
              }
            />
            <Route
              path="/command"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <CommandCenterPage />
                </Suspense>
              }
            />
            <Route
              path="/csr"
              element={
                <Suspense fallback={<LazyFallback />}>
                  <CsrImpactPage />
                </Suspense>
              }
            />
            <Route
              path="/volunteer/report/found"
              element={
                <ProtectedRoute moduleName="Volunteer Found-Person Intake Bridge">
                  <Suspense fallback={<LazyFallback />}>
                    <VolunteerReportBridgePage mode="FOUND" />
                  </Suspense>
                </ProtectedRoute>
              }
            />
            <Route
              path="/volunteer/report/missing"
              element={
                <ProtectedRoute moduleName="City Volunteer Missing-Person Assistance">
                  <Suspense fallback={<LazyFallback />}>
                    <VolunteerReportBridgePage mode="MISSING" />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* Access Denied Route */}
            <Route path="/access-denied" element={<AccessDenied />} />

            {/* Authenticated Dashboard */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Suspense fallback={<LazyFallback />}>
                    <DashboardPage />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* Missing Person Intake (NGO, VOLUNTEER, ADMIN) */}
            <Route
              path="/report/missing"
              element={
                <ProtectedRoute requiredPermission="CREATE_MISSING_REPORT" moduleName="Missing Person Report Portal">
                  <Suspense fallback={<LazyFallback />}>
                    <FamilyReportPage />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* NGO Found Intake (NGO, ADMIN) */}
            <Route
              path="/report/found"
              element={
                <ProtectedRoute requiredPermission="CREATE_FOUND_REPORT" moduleName="Rescued Person Intake">
                  <Suspense fallback={<LazyFallback />}>
                    <FoundReportPage />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* Hospital Medical Intake (HOSPITAL, ADMIN) */}
            <Route
              path="/report/hospital"
              element={
                <ProtectedRoute requiredPermission="CREATE_HOSPITAL_REPORT" moduleName="Hospital Medical Intake">
                  <Suspense fallback={<LazyFallback />}>
                    <HospitalReportPage />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* Voice/Radio AI Transcript Parser (Authorized operational & field responders) */}
            <Route
              path="/report/voice"
              element={
                <ProtectedRoute requiredPermission="USE_VOICE_AI" moduleName="Voice AI & Radio Transcript Intake">
                  <Suspense fallback={<LazyFallback />}>
                    <VoiceIntakePage />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* Match Candidate Review (REVIEWER, ADMIN strictly) */}
            <Route
              path="/review"
              element={
                <ProtectedRoute requiredPermission="REVIEW_MATCH" moduleName="Match Verification Queue">
                  <Suspense fallback={<LazyFallback />}>
                    <ReviewPage />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* Forensic Verification Dossier (REVIEWER, ADMIN strictly) */}
            <Route
              path="/dossier"
              element={
                <ProtectedRoute requiredPermission="VIEW_FORENSIC_DOSSIER" moduleName="Forensic Verification Dossier">
                  <Suspense fallback={<LazyFallback />}>
                    <DossierPage />
                  </Suspense>
                </ProtectedRoute>
              }
            />
            <Route
              path="/dossier/:sourceId/:candidateId"
              element={
                <ProtectedRoute requiredPermission="VIEW_FORENSIC_DOSSIER" moduleName="Forensic Verification Dossier">
                  <Suspense fallback={<LazyFallback />}>
                    <DossierPage />
                  </Suspense>
                </ProtectedRoute>
              }
            />

            {/* Fallback 404 */}
            <Route path="*" element={<NotFoundView />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </I18nProvider>
    </ErrorBoundary>
  );
};

export default App;
